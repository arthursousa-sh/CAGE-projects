// Icon.tsx — M10: one stroke glyph per training card and per hub tile. They are
// reminders beside a word, never a replacement for one, so they are hidden from
// assistive tech and carry no title.

import styles from './Icon.module.css';

const PATHS = {
  striking: 'M7 13V7.5A2.5 2.5 0 0 1 9.5 5H14a4 4 0 0 1 4 4v4a5 5 0 0 1-5 5h-2a4 4 0 0 1-4-4zM7 11h6M9 21h7',
  wrestling: 'M4 5c8 0 12 4 12 11M11.5 12l4.5 5 4.5-5M4 21h16',
  jiujitsu: 'M3 9h18v4H3zM10 9l4 4M14 9l-4 4M10 13l-3 7M14 13l3 7',
  strength: 'M3 12h18M6 7v10M9 9v6M18 7v10M15 9v6',
  roadwork: 'M3 17V8l4 2 3-1 5 5 5 1a1 1 0 0 1 1 1v1zM3 20h18M9.5 12.5l1.5-1.5',
  film: 'M3 5h18v12H3zM10 8.5l5 2.5-5 2.5zM8 21h8',
  sparring: 'M12 3l2 5 5-2-2 5 4 2-4 2 1 5-4-2-2 4-2-4-4 2 1-5-4-2 4-2-2-5 5 2z',
  recovery: 'M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z',
  weight: 'M5 21h14l-2-12H7zM8.5 9a3.5 3.5 0 0 1 7 0M12 14l2-3',
  life: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  ladder: 'M8 3v18M16 3v18M8 7h8M8 12h8M8 17h8',
  style: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-5 4-7 8-7s8 2 8 7',
  team: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 19c0-4 3-5 6-5s6 1 6 5M16 11a2.5 2.5 0 1 0 0-5M17 14c3 0 4 2 4 5',
  card: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg class={styles.root} viewBox="0 0 24 24" aria-hidden="true" data-icon={name}>
      <path d={PATHS[name]} />
    </svg>
  );
}
