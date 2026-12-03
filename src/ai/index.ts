/**
 * src/ai — the two AI systems behind Diaper Rush Game.
 *
 * 1. Adaptive AI (Dynamic Difficulty Adjustment): PlayerModel observes tap
 *    accuracy, streak, and reaction time; DdaController turns that into
 *    gradual, capped difficulty changes (leak speed, crawl speed, power-up
 *    spawn cadence) with a frustration guard that eases things back down
 *    after repeated explosions.
 * 2. Generative content (seeded procedural generation, fully client-side):
 *    SeededRng + generator produce a fresh baby variant, level theme, and
 *    rarity-weighted power-ups every session. No LLM, no server, no API key.
 */

export { SeededRng, mulberry32, hashSeed, randomSeed } from './rng';
export type { WeightedEntry } from './rng';
export { PlayerModel } from './playerModel';
export type { PlayerSnapshot } from './playerModel';
export { DdaController, DDA_CAPS } from './dda';
export type { DdaParams } from './dda';
export {
  generateSession,
  generateBabyVariant,
  generateTheme,
  rollPowerUp,
  POWER_UP_DEFS,
} from './generator';
export type {
  BabyVariant,
  LevelTheme,
  PowerUpDef,
  PowerUpKind,
  Accessory,
  CrawlStyle,
  SessionContent,
} from './generator';
