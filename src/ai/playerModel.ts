/**
 * PlayerModel — per-session model of how the player is doing.
 *
 * Tracks the three signals the AIClub submission promises the adaptive AI
 * reads: tap accuracy, streak, and reaction time (time from a baby becoming
 * "at risk" — leak meter crossing 75%, the cry state — to a successful tap).
 *
 * All signals are EMA-smoothed so one lucky (or unlucky) throw cannot swing
 * the difficulty, and combined into a single skill rating in [0, 1].
 * Frustration is measured separately from recent explosions: a player who
 * keeps exploding needs help, even if their raw accuracy looks fine.
 */

export interface PlayerSnapshot {
  hits: number;
  misses: number;
  /** EMA of tap accuracy (0..1). 0.5 = neutral, no data yet. */
  accuracyEma: number;
  /** EMA of reaction time in ms, null until the first measured reaction. */
  reactionMsEma: number | null;
  currentStreak: number;
  bestStreak: number;
  explosions: number;
  /** 0..1 — recent explosions inside the frustration window. */
  frustration: number;
  /** 0..1 composite skill rating. 0.5 = neutral, no data yet. */
  skill: number;
}

const ACCURACY_ALPHA = 0.2;
const REACTION_ALPHA = 0.15;
const FRUSTRATION_WINDOW_SEC = 30;

/** Reaction time mapping: 300ms = perfect, 2500ms+ = slowest counted. */
const REACTION_FAST_MS = 300;
const REACTION_SLOW_MS = 2500;

export class PlayerModel {
  private hits = 0;
  private misses = 0;
  private accuracyEma = 0.5;
  private reactionMsEma: number | null = null;
  private currentStreak = 0;
  private bestStreak = 0;
  private explosions = 0;
  private explosionTimes: number[] = [];

  recordHit(accuracy: number, reactionMs: number | null): void {
    this.hits += 1;
    this.accuracyEma += ACCURACY_ALPHA * (clamp01(accuracy) - this.accuracyEma);
    if (reactionMs !== null && Number.isFinite(reactionMs) && reactionMs >= 0) {
      this.reactionMsEma =
        this.reactionMsEma === null
          ? reactionMs
          : this.reactionMsEma + REACTION_ALPHA * (reactionMs - this.reactionMsEma);
    }
    this.currentStreak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.currentStreak);
  }

  recordMiss(): void {
    this.misses += 1;
    this.accuracyEma += ACCURACY_ALPHA * (0 - this.accuracyEma);
    this.currentStreak = 0;
  }

  recordExplosion(nowSec: number): void {
    this.explosions += 1;
    this.explosionTimes.push(nowSec);
    this.currentStreak = 0;
  }

  recordRevive(): void {
    // A revive is a second chance, not a punishment: keep the model as-is.
  }

  reset(): void {
    this.hits = 0;
    this.misses = 0;
    this.accuracyEma = 0.5;
    this.reactionMsEma = null;
    this.currentStreak = 0;
    this.bestStreak = 0;
    this.explosions = 0;
    this.explosionTimes = [];
  }

  snapshot(nowSec: number): PlayerSnapshot {
    const recent = this.explosionTimes.filter((t) => nowSec - t <= FRUSTRATION_WINDOW_SEC);
    this.explosionTimes = recent;
    // 0 explosions => 0, 1 => 0.35, 2 => 0.7, 3+ => 1.0
    const frustration = Math.min(1, recent.length * 0.35);

    const reactionScore =
      this.reactionMsEma === null
        ? 0.5
        : clamp01(
            1 - (this.reactionMsEma - REACTION_FAST_MS) / (REACTION_SLOW_MS - REACTION_FAST_MS),
          );
    const streakScore = clamp01(this.currentStreak / 12);
    // Accuracy matters most, then reaction speed, then streak.
    const skill =
      this.hits + this.misses === 0
        ? 0.5
        : clamp01(0.5 * this.accuracyEma + 0.3 * reactionScore + 0.2 * streakScore);

    return {
      hits: this.hits,
      misses: this.misses,
      accuracyEma: this.accuracyEma,
      reactionMsEma: this.reactionMsEma,
      currentStreak: this.currentStreak,
      bestStreak: this.bestStreak,
      explosions: this.explosions,
      frustration,
      skill,
    };
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
