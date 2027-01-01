// Bar.tsx — one number on a track, with an optional mark to reach. Used where a
// Meter's big row would be too much: camp status, attributes, preparation.

import type { ComponentChildren } from 'preact';
import styles from './Bar.module.css';

interface BarProps {
  label: string;
  value: number;
  /** Shown instead of the rounded value. */
  text?: ComponentChildren;
  /** A line on the track: what a clean cut needs, where a trait opens. */
  goal?: number;
  /** How much of `value` is new, painted brighter at the end of the fill. */
  gain?: number;
  tone?: 'default' | 'warn' | 'good';
  note?: ComponentChildren;
}

export function Bar({ label, value, text, goal, gain = 0, tone = 'default', note }: BarProps) {
  const shown = Math.max(0, Math.min(100, value));
  const fresh = Math.max(0, Math.min(shown, gain));
  return (
    <div class={`${styles.root} ${styles[tone]}`}>
      <div class={styles.head}>
        <span class={styles.label}>{label}</span>
        <span class={styles.value}>{text ?? Math.round(shown)}</span>
      </div>
      <div class={styles.track} role="meter" aria-label={label} aria-valuenow={Math.round(shown)} aria-valuemin={0} aria-valuemax={100}>
        <span class={styles.fill} style={`width:${shown - fresh}%`} />
        {fresh > 0 && <span class={styles.gain} style={`width:${fresh}%`} />}
        {goal !== undefined && <span class={styles.goal} style={`left:${goal}%`} />}
      </div>
      {note && <span class={styles.note}>{note}</span>}
    </div>
  );
}
