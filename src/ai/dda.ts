/**
 * DDAController — Dynamic Difficulty Adjustment.
 *
 * Layers on top of the game's existing difficulty curve
 * (baseLeakSpeed * (1 + sessionDuration * difficultyRamp)) instead of
 * replacing it. The controller turns the PlayerModel snapshot into a set of
 * multipliers, then moves the live values toward those targets GRADUALLY so
 * the player never feels a sudden jump.
 *
 * - Skilled player (high accuracy, fast reactions, long streaks):
 *   leak faster, babies crawl faster, helpful power-ups spawn less often.
 * - Struggling player (misses, recent explosions):
 *   frustration guard (rubber-banding) eases everything back down and
 *   power-ups arrive more often.
 * - Hard caps on every parameter: the game can never become impossible
 *   (multipliers floored) or boring (multipliers capped).
 */

import type { PlayerSnapshot } from './playerModel';

export interface DdaParams {
  /** Multiplier on the leak rate. Range [0.70, 1.40]. */
  leakMultiplier: number;
  /** Multiplier on crawlSpeedMin (speed after reset). Range [0.80, 1.30]. */
  crawlMinMultiplier: number;
  /** Multiplier on crawlSpeedMax (per-hit speed cap). Range [0.80, 1.35]. */
  crawlMaxMultiplier: number;
  /** Seconds between power-up spawns. Range [10, 28]. */
  powerUpIntervalSec: number;
  /** Display difficulty level, 1..10. */
  difficultyLevel: number;
  /** Human-readable skill label for the HUD. */
  skillLabel: string;
}

export const DDA_CAPS = {
  leakMin: 0.7,
  leakMax: 1.4,
  crawlMinMin: 0.8,
  crawlMinMax: 1.3,
  crawlMaxMin: 0.8,
  crawlMaxMax: 1.35,
  powerUpIntervalMin: 10,
  powerUpIntervalMax: 28,
  /** Max multiplier change per second — full swing takes ~9s. */
  maxSlewPerSec: 0.08,
  /** Max difficulty-level change per second. */
  maxLevelSlewPerSec: 0.5,
} as const;

const NEUTRAL: DdaParams = {
  leakMultiplier: 1,
  crawlMinMultiplier: 1,
  crawlMaxMultiplier: 1,
  powerUpIntervalSec: 18,
  difficultyLevel: 5,
  skillLabel: 'Terbiasa',
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function skillLabelFor(skill: number): string {
  if (skill < 0.35) return 'Pemula';
  if (skill < 0.55) return 'Terbiasa';
  if (skill < 0.75) return 'Jago';
  return 'Pro';
}

export class DdaController {
  private current: DdaParams = { ...NEUTRAL };

  /** Current (smoothed) params — difficultyLevel rounded for display. */
  get params(): DdaParams {
    return { ...this.current, difficultyLevel: Math.round(this.current.difficultyLevel) };
  }

  reset(): void {
    this.current = { ...NEUTRAL };
  }

  /**
   * Advance the controller by dt seconds. Returns the new smoothed params.
   * Safe to call every animation frame.
   */
  update(dt: number, snap: PlayerSnapshot): DdaParams {
    const target = DdaController.targetFor(snap);
    const dtClamped = Math.min(Math.max(dt, 0), 0.25);
    const maxStep = DDA_CAPS.maxSlewPerSec * dtClamped;

    this.current = {
      leakMultiplier: moveToward(this.current.leakMultiplier, target.leakMultiplier, maxStep),
      crawlMinMultiplier: moveToward(
        this.current.crawlMinMultiplier,
        target.crawlMinMultiplier,
        maxStep,
      ),
      crawlMaxMultiplier: moveToward(
        this.current.crawlMaxMultiplier,
        target.crawlMaxMultiplier,
        maxStep,
      ),
      powerUpIntervalSec: moveToward(
        this.current.powerUpIntervalSec,
        target.powerUpIntervalSec,
        DDA_CAPS.maxSlewPerSec * 10 * dtClamped, // seconds move faster than multipliers
      ),
      difficultyLevel: moveToward(
        this.current.difficultyLevel,
        target.difficultyLevel,
        DDA_CAPS.maxLevelSlewPerSec * dtClamped,
      ),
      skillLabel: target.skillLabel,
    };
    return this.params;
  }

  /** Pure target computation (no smoothing) — useful for tests. */
  static targetFor(snap: PlayerSnapshot): DdaParams {
    // skill 0..1 => skillFactor -1..1 (0 = neutral player).
    const skillFactor = (snap.skill - 0.5) * 2;
    const f = snap.frustration; // 0..1, rubber-band when high

    const leakMultiplier = clamp(
      1 + 0.4 * skillFactor - 0.3 * f,
      DDA_CAPS.leakMin,
      DDA_CAPS.leakMax,
    );
    const crawlMinMultiplier = clamp(
      1 + 0.3 * skillFactor - 0.2 * f,
      DDA_CAPS.crawlMinMin,
      DDA_CAPS.crawlMinMax,
    );
    const crawlMaxMultiplier = clamp(
      1 + 0.35 * skillFactor - 0.2 * f,
      DDA_CAPS.crawlMaxMin,
      DDA_CAPS.crawlMaxMax,
    );
    // Skilled players get fewer helpful power-ups; struggling players more.
    const powerUpIntervalSec = clamp(
      18 - 6 * skillFactor + 6 * f,
      DDA_CAPS.powerUpIntervalMin,
      DDA_CAPS.powerUpIntervalMax,
    );
    const difficultyLevel = clamp(
      Math.round(1 + snap.skill * 9 - Math.round(f * 2)),
      1,
      10,
    );

    return {
      leakMultiplier,
      crawlMinMultiplier,
      crawlMaxMultiplier,
      powerUpIntervalSec,
      difficultyLevel,
      skillLabel: skillLabelFor(snap.skill),
    };
  }
}

function moveToward(current: number, target: number, maxStep: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}
