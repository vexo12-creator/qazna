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

const RATE = 'G‘alaba = 600 ball · durang = 150 ball · 1 o‘yin uchun maks. 1200 coin';

const ITEMS: GameItemMeta[] = [
  { id: 'double', name: 'Ikki barobar mukofot', desc: 'Bu o‘yindagi coinlar 2 barobar ko‘p bo‘ladi', price: 6000, emoji: '💎' },
  { id: 'easy', name: 'Oson bot', desc: 'Bot kuchsizroq o‘ynaydi — g‘alaba osonroq', price: 4000, emoji: '🤖' },
];

const base = (key: GameKey, title: string, subtitle: string, desc: string, emoji: string, from: string, to: string): GameMeta => ({
  key, title, subtitle, desc, emoji, from, to, rateText: RATE, embed: true, items: ITEMS,
});

export const GAME_META: GameMeta[] = [
  base('billiards', 'Billiard 3D', 'Realistik bilyard · bot va onlayn',
    'Haqiqiy 3D bilyard stoli, porloq sharlar va real fizika. Sharikni cho‘ntakka tushiring va ko‘proq ochko yig‘ing.',
    '🎱', '#0f766e', '#052e2b'),
  base('chess', 'Shaxmat 3D', '3D shaxmat · bot va onlayn',
    'Marmar va yog‘och 3D taxta, haqiqiy shaxmat qoidalari. Botga qarshi yoki do‘stingiz bilan onlayn o‘ynang.',
    '♞', '#243b6b', '#0d1730'),
  base('target', 'Nishon 3D', '3D nishonga o‘q otish · bot va onlayn',
    'Haqiqiy 3D tirdon va o‘qlar. Har bir o‘q nishon markaziga qanchalik yaqin bo‘lsa, shuncha ko‘p ochko.',
    '🎯', '#7c2d2d', '#2a0d0d'),
  base('penalty', 'Penalti 3D', 'Stadionda penalti seriyasi · bot va onlayn',
    'Tungi stadion, darvoza va darvozabon. 5 tadan penalti tepib, kim ko‘proq gol ursa — o‘sha yutadi.',
    '⚽', '#166534', '#05230f'),
  base('cards', 'Karta 21', '21 (Blekdjek) jangi · bot va onlayn',
    'Yashil suvira ustida 21 ball to‘plash jangi. To‘xtash yoki yana karta olish — muvozanatni toping.',
    '🃏', '#4c1d95', '#1b0b3a'),
  base('checkers', 'Shashka 3D', '3D shashka · dona olish · bot va onlayn',
    'Yog‘och 3D taxtada shashka. Raqib donasini urib olish va oxirgi qatorga yetib shoh bo‘lish kerak.',
    '🔴', '#3f3324', '#17110a'),
  base('bomba', 'Bomba · Xazina', 'Xazina ustida tavakkal o‘yin · bot va onlayn',
    'Yopiq sandiqlarni oching: oltin ochko beradi va yana yurish imkonini beradi, bomba esa ochkoni kamaytiradi.',
    '💣', '#7a4a12', '#241203'),
  base('quoridor', 'Quoridor', 'Labirint va devorlar jangi · bot va onlayn',
    'Piyodani qarshisidagi qatorga olib boring. Devor qo‘yib raqibning yo‘lini to‘sib qo‘ying.',
    '🏰', '#14532d', '#06180d'),
  base('xo', 'X-O 3D', '3D taxtada X va O · bot va onlayn',
    'Minimalist 3D taxtada navbatma-navbat X va O qo‘ying. Uchlikni birinchi bo‘lib tuzgan yutadi.',
    '❌', '#312e81', '#0e0c2a'),
  base('uno', 'UNO', 'Rangli kartalar jangi · bot va onlayn',
    'Rang yoki raqamga mos karta tashlang. +2, +4, o‘tkazib yuborish va rang tanlash bilan raqibni qiynang.',
    '🎴', '#991b1b', '#2b0808'),
  base('mafia', 'Mafia 3D', '3D shahar · 6+ o‘yinchi · ovozli chat',
    'Tungi 3D shaharda 6 va undan ko‘p o‘yinchi yig‘iladi. Yashirin rollar: Mafia, Doktor, Komissar va tinch aholi. Kunduzi muhokama va ovoz berish, tunda maxsus rollar ishga tushadi.',
    '🕵️', '#4a1220', '#12060b'),
];

export const GAME_REWARD: Record<GameKey, { div: number; perRun: number; daily: number }> = {
  billiards: { div: 1, perRun: 1200, daily: 5000 },
  chess: { div: 1, perRun: 1200, daily: 5000 },
  target: { div: 1, perRun: 1200, daily: 5000 },
  penalty: { div: 1, perRun: 1200, daily: 5000 },
  cards: { div: 1, perRun: 1200, daily: 5000 },
  checkers: { div: 1, perRun: 1200, daily: 5000 },
  bomba: { div: 1, perRun: 1200, daily: 5000 },
  quoridor: { div: 1, perRun: 1200, daily: 5000 },
  xo: { div: 1, perRun: 1200, daily: 5000 },
  uno: { div: 1, perRun: 1200, daily: 5000 },
  mafia: { div: 1, perRun: 1200, daily: 5000 },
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
