/** The one colour of a world: a pigment that is mined in it. */
import type { Rgb } from '../view/globe/painter.ts';

/** Names and numbers stand in it, so by day each is dark enough to be read on paper: 4.5 to 1. */
const PIGMENTS: Record<string, { day: string; night: string }> = {
  malachite: { day: '#18735a', night: '#4fb08d' },
  lapis: { day: '#2a4a9a', night: '#7f9be0' },
  cinnabar: { day: '#b0382a', night: '#e0705f' },
  orpiment: { day: '#8b5c0a', night: '#d9a53c' },
  ochre: { day: '#935622', night: '#d69c60' },
  turquoise: { day: '#1f6c93', night: '#62adcf' },
};

const rgb = (hex: string): Rgb => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)) as [number, number, number];

export function accentOf(pigment: string | undefined): { day: string; night: string; rgb: { day: Rgb; night: Rgb } } {
  const p = PIGMENTS[pigment ?? 'ochre'] ?? PIGMENTS['ochre']!;
  return { ...p, rgb: { day: rgb(p.day), night: rgb(p.night) } };
}
