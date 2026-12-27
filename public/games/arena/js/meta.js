// QAZNA Arena — o‘yinlar ro‘yxati (11 o‘yin)
export const GAMES = [
  {
    key: 'billiards', title: 'Billiard 3D', emoji: '🎱', tagline: 'Realistik 8-sharli bilyard',
    desc: 'Haqiqiy 3D bilyard stoli, porloq sharlar va real fizika. Sharikni cho‘ntakka tushiring va ko‘proq ochko yig‘ing.',
    from: '#0f766e', to: '#052e2b', tags: ['3D', 'Fizika', 'Bot', 'Onlayn'],
  },
  {
    key: 'chess', title: 'Shaxmat 3D', emoji: '♞', tagline: '3D shaxmat · bot va onlayn',
    desc: 'Yog‘och va marmar taxta, haqiqiy shaxmat qoidalari. Botga qarshi yoki do‘stingiz bilan onlayn o‘ynang.',
    from: '#243b6b', to: '#0d1730', tags: ['3D', 'Bot', 'Onlayn'],
  },
  {
    key: 'target', title: 'Nishon 3D', emoji: '🎯', tagline: '3D nishonga o‘q otish',
    desc: 'Haqiqiy 3D tirdon va o‘qlar. Har bir o‘q nishon markaziga qanchalik yaqin bo‘lsa, shuncha ko‘p ochko.',
    from: '#7c2d2d', to: '#2a0d0d', tags: ['3D', 'Aniqlik', 'Bot', 'Onlayn'],
  },
  {
    key: 'penalty', title: 'Penalti 3D', emoji: '⚽', tagline: 'Stadionda penalti seriyasi',
    desc: 'Tungi stadion, darvoza va darvozabon. 5 tadan penalti tepib, kim ko‘proq gol ursa — o‘sha yutadi.',
    from: '#166534', to: '#05230f', tags: ['3D', 'Sport', 'Bot', 'Onlayn'],
  },
  {
    key: 'cards', title: 'Karta 21', emoji: '🃏', tagline: '21 (Blekdjek) jangi',
    desc: 'Yashil suvira ustida 21 ball to‘plash jangi. To‘xtash yoki yana karta olish — muvozanatni toping.',
    from: '#4c1d95', to: '#1b0b3a', tags: ['Karta', 'Bot', 'Onlayn'],
  },
  {
    key: 'checkers', title: 'Shashka 3D', emoji: '🔴', tagline: '3D shashka · dona olish',
    desc: 'Yog‘och 3D taxtada shashka. Raqib donasini urib olish va oxirgi qatorga yetib shoh bo‘lish kerak.',
    from: '#3f3324', to: '#17110a', tags: ['3D', 'Bot', 'Onlayn'],
  },
  {
    key: 'bomba', title: 'Bomba · Xazina', emoji: '💣', tagline: 'Xazina ustida tavakkal o‘yin',
    desc: 'Yopiq sandiqlarni oching: oltin ochko beradi va yana yurish imkonini beradi, bomba esa ochkoni kamaytiradi.',
    from: '#7a4a12', to: '#241203', tags: ['Tavakkal', 'Bot', 'Onlayn'],
  },
  {
    key: 'quoridor', title: 'Quoridor', emoji: '🏰', tagline: 'Labirint va devorlar jangi',
    desc: 'Piyodani qarshisidagi qatorga olib boring. Devor qo‘yib raqibning yo‘lini to‘sib qo‘ying.',
    from: '#14532d', to: '#06180d', tags: ['Strategiya', 'Bot', 'Onlayn'],
  },
  {
    key: 'xo', title: 'X-O 3D', emoji: '❌', tagline: '3D taxtada X va O',
    desc: 'Minimalist 3D taxtada navbatma-navbat X va O qo‘ying. Uchlikni birinchi bo‘lib tuzgan yutadi.',
    from: '#312e81', to: '#0e0c2a', tags: ['3D', 'Tez', 'Bot', 'Onlayn'],
  },
  {
    key: 'uno', title: 'UNO', emoji: '🎴', tagline: 'Rangli kartalar jangi',
    desc: 'Rang yoki raqamga mos karta tashlang. +2, +4, o‘tkazib yuborish va rang tanlash karta bilan raqibni qiynang.',
    from: '#991b1b', to: '#2b0808', tags: ['Karta', 'Bot', 'Onlayn'],
  },
  {
    key: 'mafia', title: 'Mafia 3D', emoji: '🕵️', tagline: '3D shahar · 6+ o‘yinchi · ovozli chat',
    desc: 'Tungi 3D shaharda 6 va undan ko‘p o‘yinchi yig‘iladi. Yashirin rollar: Mafia, Doktor, Komissar va tinch aholi. Kunduzi muhokama va ovoz berish, tunda maxsus rollar ishga tushadi.',
    from: '#4a1220', to: '#12060b', tags: ['3D', '6+ o‘yinchi', 'Ovozli chat', 'Onlayn'],
  },
];

export const GAME_MAP = Object.fromEntries(GAMES.map((g) => [g.key, g]));

export const OUTCOME_SCORE = { win: 600, draw: 150, lose: 0 };
