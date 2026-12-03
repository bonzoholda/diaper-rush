/**
 * Seeded RNG — deterministic pseudo-random numbers for procedural content.
 *
 * mulberry32 is a small, fast, well-tested PRNG. Given the same seed it always
 * produces the same sequence, which makes generated content reproducible
 * (same seed => same baby, same theme) while a fresh random seed per session
 * makes every play session feel new.
 */

export function hashSeed(input: string | number): number {
  if (typeof input === 'number') return input >>> 0;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: returns a function producing floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  // crypto-grade seed when available, Math.random fallback (browser + node).
  try {
    const g = globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
    if (g.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      g.crypto.getRandomValues(buf);
      return buf[0] >>> 0;
    }
  } catch {
    /* fall through */
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

export interface WeightedEntry<T> {
  value: T;
  weight: number;
}

export class SeededRng {
  private nextFn: () => number;

  constructor(seed: number | string = randomSeed()) {
    this.nextFn = mulberry32(hashSeed(seed));
  }

  /** Float in [0, 1). */
  next(): number {
    return this.nextFn();
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + this.nextFn() * (max - min);
  }

  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Uniform pick from an array. */
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.nextFn() * arr.length)];
  }

  /** Weighted pick; entries with higher weight are more likely. */
  weightedPick<T>(entries: readonly WeightedEntry<T>[]): T {
    const total = entries.reduce((s, e) => s + e.weight, 0);
    let roll = this.nextFn() * total;
    for (const e of entries) {
      roll -= e.weight;
      if (roll <= 0) return e.value;
    }
    return entries[entries.length - 1].value;
  }

  /** Fisher-Yates shuffle (returns a new array). */
  shuffle<T>(arr: readonly T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.nextFn() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}
