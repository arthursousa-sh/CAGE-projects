// Options.tsx — a list of exclusive picks with room to explain each one: a
// style, a signature move, an entrance. Real buttons with a pressed state, so it
// works by touch, by keyboard and out loud.

import type { ComponentChildren } from 'preact';
import styles from './Options.module.css';

interface OptionsProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string; hint?: string; flag?: string; icon?: ComponentChildren }[];
  value: T | null;
  onPick: (id: T) => void;
  /** Short options side by side instead of stacked. */
  grid?: boolean;
}

export function Options<T extends string>({ label, options, value, onPick, grid }: OptionsProps<T>) {
  return (
    <div class={`${styles.root}${grid ? ` ${styles.grid}` : ''}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id} type="button" aria-pressed={option.id === value}
          class={styles.option} data-option={option.id} onClick={() => onPick(option.id)}
        >
          {option.icon}
          <span class={styles.text}>
            {option.flag && <span class={styles.flag}>{option.flag}</span>}
            <span class={styles.name}>{option.label}</span>
            {option.hint && <span class={styles.hint}>{option.hint}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
