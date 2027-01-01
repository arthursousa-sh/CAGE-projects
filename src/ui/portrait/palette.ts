// palette.ts — the portrait's colours, and the one operation done on them.

export const SKIN_TONES = ['#4B2E20', '#6E4429', '#925E38', '#B57F52', '#D3A57A', '#EBC7A0'] as const;
export const HAIR_COLORS = ['#2B1B12', '#4A2E1D', '#85552A', '#C79A45', '#161517', '#9B9A96'] as const;

/** Tattoo ink reads dark on every tone. */
export const INK = '#13202E';

/** The eight shorts and four gloves of M11, indexed by `Gear`. */
export const SHORTS = ['#23232B', '#C2352B', '#2A5FA8', '#2C7A4B', '#E2B33B', '#E0702A', '#6A3C98', '#EDE8DC'] as const;
export const GLOVES = ['#1C1C22', '#B52E26', '#285797', '#E8E3D6'] as const;

/** Blend two #rrggbb colours: 0 is all `a`, 1 is all `b`. */
export function mix(a: string, b: string, amount: number): string {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  let out = '#';
  for (const at of [1, 3, 5]) {
    const value = Math.round(channel(a, at) * (1 - amount) + channel(b, at) * amount);
    out += value.toString(16).padStart(2, '0');
  }
  return out.toUpperCase();
}
