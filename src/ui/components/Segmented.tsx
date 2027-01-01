// Segmented.tsx — a short row of options where exactly one is on. Buttons with
// aria-pressed rather than a tablist: nothing here owns a panel. Choices that
// need a sentence each are Options.tsx.

import { t } from '../../i18n';
import styles from './Segmented.module.css';

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
}

export function Segmented<T extends string>({ label, options, value, onPick }: SegmentedProps<T>) {
  return (
    <div class={styles.root} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          class={styles.option}
          aria-pressed={option.id === value}
          onClick={() => onPick(option.id)}
        >
          <span class={styles.label}>{option.label}</span>
          {option.id === value && <span class="sr-only">{t('common.selected')}</span>}
        </button>
      ))}
    </div>
  );
}
