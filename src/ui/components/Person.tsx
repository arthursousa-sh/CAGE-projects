// Person.tsx — M13: one of the people around the fighter, saying something.

import { castFace, castFor, CAST_SHIRTS, type CastRole } from '../../career/cast';
import { t } from '../../i18n';
import type { CareerState } from '../../state/store';
import { Portrait } from '../portrait/Portrait';
import type { Expression } from '../portrait/draw';
import styles from './Person.module.css';

interface PersonProps {
  career: CareerState;
  who: CastRole;
  line: string;
  expression?: Expression;
}

export function Person({ career, who, line, expression }: PersonProps) {
  return (
    <figure class={styles.root} data-person={who}>
      <Portrait face={castFace(career, who)} shirt={CAST_SHIRTS[who]} size="76px" expression={expression} />
      <div>
        <blockquote class={styles.line}>{line}</blockquote>
        <figcaption class={styles.who}>{t('aftermath.says', { name: castFor(career)[who], role: t(`cast.role.${who}`) })}</figcaption>
      </div>
    </figure>
  );
}
