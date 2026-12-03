/**
 * Generative content — seeded PROCEDURAL content generation, fully client-side.
 *
 * Honest framing: this is the game's "generative AI" layer. There is NO LLM,
 * no server model, no API key, and zero cost — every variant, theme, and
 * power-up is produced on the player's device from a seeded RNG, so content
 * is fresh every session while staying reproducible for a given seed.
 *
 * - Baby variants: skin tone, outfit color, accessory, size, crawl style,
 *   and a name — combinatorial, so babies differ every session.
 * - Level themes: named palettes + mood, applied to the nursery decor.
 * - Power-ups: rarity-weighted types with real in-game effects.
 */

import { SeededRng, randomSeed } from './rng';

export type Accessory = 'none' | 'bow' | 'cap' | 'headband' | 'beanie';
export type CrawlStyle = 'steady' | 'zippy' | 'wanderer';

export interface BabyVariant {
  name: string;
  skinTone: string;
  outfitColor: string;
  accessory: Accessory;
  /** Sprite/group scale factor. */
  size: number;
  crawlStyle: CrawlStyle;
}

export interface LevelTheme {
  name: string;
  mood: string;
  /** Accent color (hex, e.g. '#f59e0b'). */
  accent: string;
  toyColor: string;
  ballColor: string;
}

export type PowerUpKind = 'slow-mo' | 'double-points' | 'shield' | 'wide-wipe';

export interface PowerUpDef {
  kind: PowerUpKind;
  label: string;
  emoji: string;
  rarity: 'common' | 'rare' | 'epic';
  /** Rarity weight used by the weighted roll. */
  weight: number;
  /** Effect duration in seconds (0 = instant / until used). */
  durationSec: number;
  color: string;
  blurb: string;
}

export const POWER_UP_DEFS: readonly PowerUpDef[] = [
  {
    kind: 'slow-mo',
    label: 'Slow-Mo',
    emoji: '🐢',
    rarity: 'common',
    weight: 40,
    durationSec: 6,
    color: '#38bdf8',
    blurb: 'Leak 2x lebih lambat selama 6 dtk',
  },
  {
    kind: 'double-points',
    label: 'Double Points',
    emoji: '⭐',
    rarity: 'common',
    weight: 30,
    durationSec: 10,
    color: '#f59e0b',
    blurb: 'Skor 2x selama 10 dtk',
  },
  {
    kind: 'shield',
    label: 'Shield',
    emoji: '🛡️',
    rarity: 'rare',
    weight: 20,
    durationSec: 0,
    color: '#34d399',
    blurb: 'Menahan 1 ledakan berikutnya',
  },
  {
    kind: 'wide-wipe',
    label: 'Wide Wipe',
    emoji: '🧼',
    rarity: 'epic',
    weight: 10,
    durationSec: 0,
    color: '#c084fc',
    blurb: 'Popok langsung bersih +150 poin',
  },
];

const BABY_NAMES = [
  'Kiko', 'Momo', 'Bimo', 'Lala', 'Dede', 'Caca', 'Rio', 'Nala',
  'Timo', 'Sasa', 'Bubu', 'Kiki', 'Pippo', 'Lulu', 'Dodo', 'Mimi',
] as const;

const SKIN_TONES = ['#ffe0bd', '#f5c99b', '#e8b88a', '#d9a066', '#c98d5f', '#f7d7b0'] as const;
const OUTFIT_COLORS = ['#f59e0b', '#38bdf8', '#f472b6', '#34d399', '#a78bfa', '#fb7185', '#facc15'] as const;

const THEMES: readonly LevelTheme[] = [
  { name: 'Sunset Nursery', mood: 'hangat & santai', accent: '#f59e0b', toyColor: '#3b82f6', ballColor: '#ef4444' },
  { name: 'Ocean Calm', mood: 'tenang & sejuk', accent: '#38bdf8', toyColor: '#0ea5e9', ballColor: '#f472b6' },
  { name: 'Candy Pop', mood: 'ceria & manis', accent: '#f472b6', toyColor: '#a78bfa', ballColor: '#facc15' },
  { name: 'Jungle Mint', mood: 'segar & lincah', accent: '#34d399', toyColor: '#22c55e', ballColor: '#fb923c' },
  { name: 'Midnight Lullaby', mood: 'hening & malam', accent: '#a78bfa', toyColor: '#6366f1', ballColor: '#f59e0b' },
  { name: 'Berry Rush', mood: 'berani & cepat', accent: '#fb7185', toyColor: '#e11d48', ballColor: '#38bdf8' },
];

export function generateBabyVariant(rng: SeededRng): BabyVariant {
  return {
    name: rng.pick(BABY_NAMES),
    skinTone: rng.pick(SKIN_TONES),
    outfitColor: rng.pick(OUTFIT_COLORS),
    accessory: rng.weightedPick([
      { value: 'none' as Accessory, weight: 40 },
      { value: 'bow' as Accessory, weight: 20 },
      { value: 'cap' as Accessory, weight: 15 },
      { value: 'headband' as Accessory, weight: 15 },
      { value: 'beanie' as Accessory, weight: 10 },
    ]),
    size: rng.range(0.88, 1.12),
    crawlStyle: rng.weightedPick([
      { value: 'steady' as CrawlStyle, weight: 50 },
      { value: 'zippy' as CrawlStyle, weight: 25 },
      { value: 'wanderer' as CrawlStyle, weight: 25 },
    ]),
  };
}

export function generateTheme(rng: SeededRng): LevelTheme {
  return rng.pick(THEMES);
}

/** Rarity-weighted power-up roll. */
export function rollPowerUp(rng: SeededRng): PowerUpDef {
  return rng.weightedPick(POWER_UP_DEFS.map((d) => ({ value: d, weight: d.weight })));
}

export interface SessionContent {
  seed: number;
  theme: LevelTheme;
  baby: BabyVariant;
}

/** One fresh session: random seed => new baby + new theme every play. */
export function generateSession(seed: number = randomSeed()): SessionContent {
  const rng = new SeededRng(seed);
  return { seed: seed >>> 0, theme: generateTheme(rng), baby: generateBabyVariant(rng) };
}
