// Tip.tsx — M10/M16: one sentence, once. Remembered per device (Settings can
// bring them back), because a second career does not need the first one's advice.

import type { ComponentChildren } from 'preact';
import { t } from '../../i18n';
import type { TipId } from '../../state/settings';
import { useCageStore } from '../../state/store';
import styles from './Tip.module.css';

export function Tip({ id, children }: { id: TipId; children: ComponentChildren }) {
  const seen = useCageStore((s) => s.settings.seenTips.includes(id));
  const markTipSeen = useCageStore((s) => s.markTipSeen);
  if (seen) return null;
  return (
    <aside class={styles.root} data-tip={id}>
      <p>{children}</p>
      <button type="button" class={styles.close} onClick={() => markTipSeen(id)}>{t('common.gotIt')}</button>
    </aside>
  );
}
