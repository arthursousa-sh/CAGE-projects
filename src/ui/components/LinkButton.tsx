// LinkButton.tsx — a link that looks like a Button. A button inside a link is
// two controls in one place: a screen reader announces both and the keyboard
// stops twice, so a control that navigates is an <a> and nothing else.

import type { ComponentChildren } from 'preact';
import styles from './Button.module.css';

interface LinkButtonProps {
  /** A route, with its slash: `/camp`. */
  to: string;
  variant?: 'primary' | 'ghost';
  block?: boolean;
  label?: string;
  onClick?: () => void;
  children: ComponentChildren;
}

export function LinkButton({ to, variant = 'ghost', block, label, onClick, children }: LinkButtonProps) {
  return (
    <a
      class={[styles.root, styles.link, styles[variant], block ? styles.block : ''].filter(Boolean).join(' ')}
      href={`#${to}`}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </a>
  );
}
