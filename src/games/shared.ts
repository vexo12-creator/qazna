// Gaming: umumiy turlar
export type GameKey = 'street' | 'chess';

export interface GameProps {
  owned: Set<string>;
  onScore: (score: number) => void;
  onEnd: (score: number) => void;
}

export function hasItem(owned: Set<string>, game: GameKey, item: string): boolean {
  return owned.has(`game:${game}:${item}`);
}
