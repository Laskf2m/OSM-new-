// Gerador pseudoaleatório determinístico (sfc32) + utilitários.
// O estado é um array de 4 inteiros de 32 bits, serializável no save.

export type RngState = [number, number, number, number];

export interface Rng {
  /** número em [0, 1) */
  next(): number;
  /** inteiro em [min, max] (inclusivo) */
  int(min: number, max: number): number;
  /** real em [min, max) */
  range(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(arr: readonly T[]): T;
  /** escolhe índice com probabilidade proporcional ao peso */
  weighted(weights: readonly number[]): number;
  normal(mean?: number, sd?: number): number;
  shuffle<T>(arr: T[]): T[];
  state(): RngState;
}

/** hash de string → inteiro de 32 bits (cyrb53 reduzido). */
export function hashString(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

function seedState(seed: number): RngState {
  const s = seed >>> 0;
  return [s ^ 0x9e3779b9, (s * 0x85ebca6b) >>> 0, (s ^ 0xc2b2ae35) >>> 0, 1];
}

export function createRng(seedOrState: number | RngState): Rng {
  let [a, b, c, d] = typeof seedOrState === 'number' ? seedState(seedOrState) : seedOrState;
  const next = (): number => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  if (typeof seedOrState === 'number') for (let i = 0; i < 15; i++) next();

  let spare: number | null = null;
  const rng: Rng = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    range: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    weighted: (weights) => {
      let total = 0;
      for (const w of weights) total += w > 0 ? w : 0;
      if (total <= 0) return Math.floor(next() * weights.length);
      let r = next() * total;
      for (let i = 0; i < weights.length; i++) {
        const w = weights[i] > 0 ? weights[i] : 0;
        if (r < w) return i;
        r -= w;
      }
      return weights.length - 1;
    },
    normal: (mean = 0, sd = 1) => {
      if (spare !== null) {
        const v = spare;
        spare = null;
        return mean + sd * v;
      }
      let u = 0, v = 0, s = 0;
      do {
        u = next() * 2 - 1;
        v = next() * 2 - 1;
        s = u * u + v * v;
      } while (s >= 1 || s === 0);
      const m = Math.sqrt((-2 * Math.log(s)) / s);
      spare = v * m;
      return mean + sd * u * m;
    },
    shuffle: (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    state: () => [a >>> 0, b >>> 0, c >>> 0, d >>> 0],
  };
  return rng;
}

/** RNG independente derivado de uma semente e de uma chave (ex.: id da partida). */
export function subRng(seed: number, key: string): Rng {
  return createRng(hashString(key, seed));
}
