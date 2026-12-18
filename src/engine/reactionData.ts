export const coefficients = {
  Burning: 0.25,
  Swirl: 0.6,
  Superconduct: 1.5,
  "Electro-Charged": 2,
  Bloom: 2,
  Overloaded: 2.75,
  Shatter: 3,
  Hyperbloom: 3,
  Burgeon: 3,
} as const;
export type Transformative = keyof typeof coefficients;
