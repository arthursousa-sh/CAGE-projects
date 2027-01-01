// Tag.tsx — a small fact with a tone: what is at stake, who is favoured, what
// is urgent. Never the only carrier of the information: the word is the tag.

import type { ComponentChildren } from 'preact';
import styles from './Tag.module.css';

export type TagTone = 'plain' | 'good' | 'bad' | 'gold' | 'hot';

export function Tag({ tone = 'plain', children }: { tone?: TagTone; children: ComponentChildren }) {
  return <span class={`${styles.root} ${styles[tone]}`}>{children}</span>;
}
