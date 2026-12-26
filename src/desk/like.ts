/** What the distance of two drawings (`compare.ts`) says for their being one sign, in nats: measured over 740 pairs of signs in clay and in ink. */
const LIKE: readonly [number, number][] = [[0, 9], [0.18, 9], [0.25, 7], [0.32, 4], [0.38, 1.8], [0.45, 0.1], [0.52, -1.1], [0.6, -1.8], [0.75, -2.4], [1, -3]];

export function likeness(d: number): number {
  for (let i = 1; i < LIKE.length; i++) {
    const [x0, y0] = LIKE[i - 1]!, [x1, y1] = LIKE[i]!;
    if (d <= x1) return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0);
  }
  return -3;
}
